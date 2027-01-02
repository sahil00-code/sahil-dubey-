// PITWALL — Driver mode: you drive your car. Track-relative vehicle model
// (arc length s, lateral offset lat, heading error psi) on the same spline the
// AI uses, so tyres, fuel, weather and pit strategy all feed into grip & power.
(function (PW) {
  const D = (PW.Drive = {
    active: false, assist: 'medium', keys: {}, touch: {},
    input: { thr: 0, brk: 0, steer: 0, hasSteer: false },
    hud: { off: false, lock: false, flat: 0, drs: false, tow: false, spun: false, impact: 0, wall: false, soc: 0.8, boost: false, ovt: false, clip: false },
  });
  let WB = 3.4; // wheelbase (m): 3.4 in 2026, 3.6 for the 2024 classic cars

  window.addEventListener('keydown', (e) => {
    D.keys[e.code] = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') D.gasTap = true; // auto throttle: a tap shorter than a frame still counts
    if (D.active && /^Arrow/.test(e.code) && e.target.tagName !== 'INPUT') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { D.keys[e.code] = false; });
  window.addEventListener('blur', () => { D.keys = {}; D.touch = {}; });

  // Racing line the AI follows (inside at apexes); shared with the 3D view.
  D.lineLat = (tr, s) => {
    const k = tr.kap[Math.floor(PW.mod(s + 10, tr.L) / tr.ds) % tr.K];
    return Math.sign(k) * Math.min(1, Math.abs(k) * 140) * 4;
  };

  D.readInput = function (dt) {
    const k = D.keys, t = D.touch, I = D.input;
    let thr = k.ArrowUp || k.KeyW || t.gas ? 1 : 0;
    let brk = k.ArrowDown || k.KeyS || t.brake ? 1 : 0;
    let boost = k.ShiftLeft || k.ShiftRight || k.KeyE || k.KeyX || t.boost ? 1 : 0;
    let st = (k.ArrowRight || k.KeyD || t.right ? 1 : 0) - (k.ArrowLeft || k.KeyA || t.left ? 1 : 0);
    let analog = false;
    try {
      const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
      const gp = pads.find((g) => g && g.connected);
      if (gp) {
        const ax = gp.axes[0] || 0;
        if (Math.abs(ax) > 0.08) { st = ax; analog = true; }
        const rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0;
        if (rt > 0.05) thr = Math.max(thr, rt);
        if (lt > 0.05) brk = Math.max(brk, lt);
        if (gp.buttons[0] && gp.buttons[0].pressed) thr = 1;
        if (gp.buttons[1] && gp.buttons[1].pressed) brk = 1;
        if ((gp.buttons[2] && gp.buttons[2].pressed) || (gp.buttons[5] && gp.buttons[5].pressed)) boost = 1;
      }
    } catch (e) { /* gamepad API unavailable */ }
    // auto throttle (setting): one press of GAS latches it, and from then the car drives flat out unless
    // you brake. The start lights and a pit stop unlatch it, so launches stay yours to time
    if (PW.Settings && PW.Settings.get('autoGas') && D.active) {
      if (PW.UI.startSeq) D.autoLatch = false;
      else if (thr > 0.5 || D.gasTap) D.autoLatch = true;
      if (D.autoLatch) thr = brk > 0.5 ? 0 : 1;
    } else D.autoLatch = false;
    D.gasTap = false;
    if (D.autoLatch !== D.autoShown) { D.autoShown = D.autoLatch; const g = document.querySelector('#touchpad .gas'); if (g) { g.classList.toggle('auto', !!D.autoLatch); g.textContent = D.autoLatch ? 'AUTO' : 'GAS'; } }
    const tu = D.tune || { steer: 1, accel: 1, brake: 1 };
    I.thr += (thr - I.thr) * Math.min(1, dt * 10 * tu.accel);
    I.brk += (brk * Math.min(1, tu.brake) - I.brk) * Math.min(1, dt * 14 * tu.brake);
    if (analog) I.steer = st;
    else {
      const rate = (Math.sign(st) !== Math.sign(I.steer) ? 5 : 2.6) * tu.steer; // quick return to centre
      I.steer += PW.clamp(st - I.steer, -dt * rate, dt * rate);
    }
    I.hasSteer = Math.abs(st) > 0.05;
    I.boost = !!boost;
  };

  // ---- damage: front wing (left/right), rear wing, floor, suspension (0 = fine, 1 = wrecked)
  const mode = () => (PW.Settings ? PW.Settings.get('damage') : 'full') || 'full';
  D.dmgFx = function (c) {
    const d = c.dmg;
    if (!d || mode() !== 'full') return { grip: 1, steer: 1, vmax: 1, pull: 0 };
    const fw = (d.fwL + d.fwR) / 2 + Math.abs(d.fwL - d.fwR) * 0.25;
    return {
      grip: (1 - 0.14 * fw) * (1 - 0.1 * d.floor) * (1 - 0.06 * d.rw) * (1 - 0.05 * d.susp),
      steer: 1 - 0.18 * fw,
      vmax: 1 - 0.015 * d.floor - 0.012 * fw,
      pull: (d.susp * 0.035 * (d.suspSide || 1)) + (d.fwR - d.fwL) * 0.02, // the car drifts towards the damaged side: counter-steer
    };
  };
  // speed in m/s; side +1 = the car's right (+lat), −1 = its left; kind 'wall' (psi = heading into it), 'car' (front contact) or 'side'
  D.damage = function (race, c, kind, speed, side, psi) {
    if (mode() === 'off' || race.cfg.timeTrial || (c.dmgCool || 0) > race.t) return;
    c.dmgCool = race.t + 0.4;
    const d = c.dmg || (c.dmg = { fwL: 0, fwR: 0, rw: 0, floor: 0, susp: 0, suspSide: 1 });
    const s = PW.clamp((speed - 10) / 45, 0, 1.2), R = side > 0, add = (k, x) => (d[k] = PW.clamp(d[k] + x, 0, 1));
    const near = R ? 'fwR' : 'fwL', far = R ? 'fwL' : 'fwR';
    if (kind === 'wall') {
      if (Math.abs(psi || 0) > 0.25) { add(near, s * 0.9); add(far, s * 0.3); } // nose first
      else { add(near, s * 0.45); add('susp', s * 0.5); d.suspSide = R ? 1 : -1; } // side swipe takes a wheel; the car pulls that way
      if (s > 0.7) { add('floor', s * 0.3); add('rw', s * 0.25); }
    } else if (kind === 'car') { add(near, s * 0.6); add(far, s * 0.35); }
    else { add('floor', s * 0.15); add(near, s * 0.2); }
    // the engineer reports each part once
    const said = c.dmgSaid || (c.dmgSaid = {});
    const tell = (k, cond, msg) => { if (cond && !said[k]) { said[k] = true; race.say(msg, 'player', c); D.onDamage && D.onDamage(msg); } };
    tell('fw', Math.max(d.fwL, d.fwR) > 0.3, `Front wing damage, ${d.fwR > d.fwL ? 'right' : 'left'} side. Box for a new nose when you can (BOX).`);
    tell('susp', d.susp > 0.35, `Suspension damage: the car will pull to the ${d.suspSide > 0 ? 'right' : 'left'}. We can't fix that in the pits.`);
    tell('floor', d.floor > 0.3, 'Floor damage, we\'re losing downforce. Nothing we can do, keep it on the road.');
    tell('rw', d.rw > 0.3, 'Rear wing damage, the rear will be loose. We can change it at the stop.');
  };

  D.place = function (c) {
    c.dlat = c.grid % 2 ? 2.6 : -2.6; c.psi = 0; c.speed = 0;
  };

  D.recover = function (race, c) {
    if (!c || c.state !== 'run') return;
    c.dlat = D.lineLat(race.track, c.dist); c.psi = 0; c.speed = 8;
    D.hud.spun = false;
    race.say('Car recovered to the track. Lost some time there.', 'player', c);
  };

  D.update = function (race, c, dt) {
    const tr = race.track, L = tr.L, R = race.R, I = D.input, H = D.hud;
    const classic = race.cfg.era === '2024'; WB = classic ? 3.6 : 3.4;
    D.readInput(dt);
    const s0 = PW.mod(c.dist, L);
    const k = tr.kap[Math.floor(s0 / tr.ds) % tr.K];
    let lat = c.dlat || 0, psi = c.psi || 0, v = c.speed || 0;
    // The same lap-time model the AI uses decides how much grip & power you have.
    const kf = PW.clamp(R.refLap / c.target, 0.55, 1.04);
    const off = Math.abs(lat) > 7.6;
    const su = D.setupFx || { grip: 1, vmax: 1, acc: 1, steer: 1 }; // car setup from the garage
    const DG = D.dmgFx(c);
    const bank = tr.banked ? tr.bankAt(s0).t : 0; // banking: gravity helps hold the car in
    const grip = (race.def.grip + 9.81 * bank * 1.6) * kf * kf * (off ? 0.55 : 1) * (classic ? 1.04 : 1) * su.grip * (1 + ((su.stab || 1) - 1) * 0.25) * DG.grip * (D.gripFx ? D.gripFx(race, c, s0, lat) : 1) * (1 - 0.04 * (c.flat || 0)); // a flat-spotted tyre grips a little less
    let thr = I.thr, brk = I.brk;

    // 2026 rules: active aero ("straight mode") for everyone in the straight zones,
    // a battery that is drained by deployment and refilled under braking, and an
    // Overtake mode unlocked by being within a second of the car ahead at a zone.
    const ss = s0;
    const zone = tr.zones.find((z) => ss > z.s0 && ss < z.s1);
    const green = race.flag === 'green';
    H.drs = green && !!zone && (!classic || ((race.cfg.timeTrial || race.leaderLap >= 2) && !!c.drsArmed)); // 2024: DRS only within a second at the detection point
    H.tow = green && c.aheadGapT < 0.9 && c.aheadGap > 7 && Math.abs(k) < 1 / 400;
    if (c.soc == null) c.soc = race.cfg.timeTrial ? 1 : 0.8;
    if (zone && c.ovtZone !== zone) { // detection point at the start of each zone
      c.ovtZone = zone; c.drsArmed = race.cfg.timeTrial || c.aheadGapT < 1.0; // free DRS in practice, qualifying and time trial
      if (classic) { if (c.drsArmed && green && race.leaderLap >= 2) D.onDRS && D.onDRS(); } else
      if (green && race.leaderLap >= 1 && c.aheadGapT < 1.0 && !race.cfg.timeTrial) { c.ovtUntil = c.dist + tr.L * 0.5; D.onOvertake && D.onOvertake(); }
    }
    if (!zone && c.ovtZone && PW.mod(ss - c.ovtZone.s1, tr.L) > 30) c.ovtZone = null;
    H.ovt = !classic && (c.ovtUntil || -1) > c.dist;
    H.boost = !classic && I.boost && c.soc > 0.02 && green; // 2024: no manual boost
    H.clip = !classic && c.soc <= 0.02;
    const ers = H.clip ? 0.8 : H.boost ? (H.ovt ? 1.22 : 1.14) : 1; // electrical share of the power
    const vmax = 92 * kf * su.vmax * DG.vmax * (classic ? 0.985 : 1) * (H.drs ? (classic ? 1.035 : 1.03) : 1) * (H.tow ? 1.02 : 1) * (H.clip ? 0.95 : H.boost ? (H.ovt ? 1.04 : 1.025) : 1) * (D.vmaxFx ? D.vmaxFx(race, c, s0) : 1); // wind.js: head/tailwind

    // assists
    const assistCost = D.assist === 'full' ? 0.965 : D.assist === 'medium' ? 0.985 : 1; // assists are safe, not fast
    const profV = tr.speedAt(s0 + v * 0.12) * kf * assistCost * (1 - Math.abs(lat) * 0.004);
    if (D.assist !== 'off' && v > profV + 1.2) { brk = Math.max(brk, PW.clamp((v - profV) / 4, 0.1, 1)); thr = 0; }
    let cap = Infinity;
    if (race.formation) cap = Math.min(48, tr.speedAt(s0) * 0.6); // formation lap pace
    else if (race.flag === 'vsc') cap = tr.speedAt(s0) / 1.38;
    else if (race.flag === 'sc') cap = tr.speedAt(s0) / (c.aheadGap > 45 ? 1.12 : 1.42);
    if (v > cap) { thr = 0; brk = Math.max(brk, 0.35); }

    // steering (angle in rad), speed-sensitive for keyboards
    const steerMax = su.steer * DG.steer * (0.3 / (1 + v / 28)) * PW.clamp(0.75 + 0.25 * ((D.tune && D.tune.steer) || 1), 0.8, 1.15);
    let ang = I.steer * steerMax;
    if (c.locked) ang *= 0.35; // locked front wheels hardly steer
    const kAhead = tr.kap[Math.floor(PW.mod(s0 + Math.max(6, v * 0.35), L) / tr.ds) % tr.K];
    if (D.assist === 'full') {
      const want = D.lineLat(tr, s0 + v * 0.6);
      const auto = PW.clamp(Math.atan(WB * kAhead) - psi * 1.4 - (lat - want) * 0.035, -0.35, 0.35);
      ang = I.hasSteer ? ang * 0.75 + auto * 0.25 : auto;
    } else if (D.assist === 'medium' && !I.hasSteer) {
      ang += Math.atan(WB * kAhead) * 0.55 - psi * 0.5;
    }
    let yaw = (v * Math.tan(ang)) / WB + DG.pull * Math.min(1, v / 40);
    const aLat = Math.abs(v * yaw);
    H.slide = v > 12 ? PW.clamp((aLat - grip * 0.88) / (grip * 0.3), 0, 1) : 0; // tyres at the limit: squeal
    if (aLat > grip && v > 1) {
      yaw = (Math.sign(yaw) * grip) / v;
      v -= (aLat - grip) * 0.06 * dt; // understeer scrub
    }

    // lock-ups: more brake than the tyres can hold (a wet track, cold tyres, braking while
    // turning in) locks the fronts. Braking falls to sliding friction and the tyre flat-spots.
    // Full assists act like ABS, and Medium's automatic braking never locks.
    let brkF = brk * 42 * (su.brake || 1) * (off ? 0.55 : 1) * (D.brakeFx ? D.brakeFx(race, c) : 1); // brakes.js: hot brakes fade
    H.lock = false;
    if (brk > 0.05 && v > 15 && (D.assist === 'off' || (D.assist === 'medium' && I.brk > 0.5)) && !race.formation && !off) { // Medium: only your own brake pedal locks them
      const brakeGrip = grip * (1 + 0.9 * Math.min(1, v / 70)) * 1.45;
      if (Math.hypot(brkF, aLat) > brakeGrip) {
        H.lock = true; brkF = brakeGrip * 0.8;
        c.flat = Math.min(1, (c.flat || 0) + dt * 0.35 * Math.min(1.5, v / 50));
        H.slide = Math.max(H.slide, 0.85);
      }
    }
    c.locked = H.lock; H.flat = c.flat || 0;
    c.brkF = brkF; // braking effort (m/s²), heats the brakes
    // traction.js: too much throttle for the rear tyres spins them up
    H.spin = 0;
    if (D.tractionFx && thr > 0.05) thr = D.tractionFx(race, c, thr, thr * (16 * su.acc * ers * (1 - v / vmax) + 1) * kf * kf, aLat, grip, v, dt, off);
    c.thrEff = thr; // throttle actually applied after the assists (fuel.js)
    // longitudinal
    let acc = thr * (16 * su.acc * ers * (1 - v / vmax) + 1) * kf * kf - brkF - (1 - thr) * (0.0006 * v * v + 0.4);
    if (off) acc -= 3 + v * 0.07;
    if (c.fuel <= 0) acc -= 1.2;
    v = Math.max(0, v + acc * dt);
    // battery: deploy on throttle (boost burns it 3x, less in Overtake mode), harvest under braking and lift-off
    const drain = thr * (0.011 + (H.boost ? (H.ovt ? 0.02 : 0.03) : 0)), harvest = brk * 0.07 + (thr < 0.1 && v > 20 ? 0.012 : 0);
    if (!classic) c.soc = PW.clamp(c.soc + (harvest - drain) * dt, 0, 1);
    H.soc = c.soc;

    // kinematics in track coordinates
    const sdot = (v * Math.cos(psi)) / Math.max(0.2, 1 - k * lat);
    lat += v * Math.sin(psi) * dt;
    psi += (yaw - k * sdot) * dt;
    while (psi > Math.PI) psi -= 2 * Math.PI;
    while (psi < -Math.PI) psi += 2 * Math.PI;
    c.dist += sdot * dt;

    // barriers (pit wall separates the pit lane on the pit straight)
    const sNow = PW.mod(c.dist, L), into = PW.mod(sNow - tr.pitIn, L);
    const pitRun = into < tr.pitLen;
    const wallPit = pitRun ? 13.8 : 16.3;
    H.wall = false;
    if (lat * tr.pitSide > wallPit || lat * -tr.pitSide > 16.3) {
      const lim = lat * tr.pitSide > 0 ? wallPit : 16.3;
      lat = Math.sign(lat) * lim;
      if (v > 12) { H.impact = Math.min(1, v / 60); if (!c.dmgSaid || v > 40) race.say(v > 40 ? 'Big hit on the barrier! Car is damaged… keep going.' : 'Touched the wall.', 'player', c); D.damage(race, c, 'wall', v, Math.sign(lat), psi); }
      v *= 0.5; psi = -psi * 0.3; H.wall = true;
    }

    // contact with other cars
    for (const o of race.cars) {
      if (o === c || o.state !== 'run') continue;
      const ds = PW.mod(o.dist - c.dist + L / 2, L) - L / 2;
      if (Math.abs(ds) > 5.4) continue;
      const vm = PW.View3D && PW.View3D.cars && PW.View3D.cars.get(o.id);
      const olat = vm ? vm.lat : D.lineLat(tr, o.dist);
      const dl = lat - olat;
      if (Math.abs(dl) < 1.95) {
        // dl > 0: the other car is on our left, so contact is on that side
        if (ds > 0) { const close = v - (o.speed || 0); if (close > 6) { D.onContact && D.onContact(race, c, o, close); D.damage(race, c, 'car', 10 + close * 2.2, -Math.sign(dl || 1)); if (race.hurt) race.hurt(o, 'rear', PW.clamp(close / 25, 0.15, 0.9), 'after you hit them'); } c.dist += ds - 5.4; v = Math.min(v, (o.speed || 0) * 0.96); }
        else if (Math.abs(ds) < 3 && v > 25 && Math.abs(dl) < 1.6) { D.damage(race, c, 'side', 10 + v * 0.3, -Math.sign(dl || 1)); if (race.hurt && (o.dmgCool || 0) < race.t) { o.dmgCool = race.t + 1; race.hurt(o, 'side', 0.25, 'after banging wheels with you'); } }
        lat += Math.sign(dl || 1) * (1.95 - Math.abs(dl)) * 0.6;
        if (Math.abs(ds) < 5 && v > 10) H.impact = Math.max(H.impact, 0.35);
      }
    }

    c.dlat = lat; c.psi = psi; c.speed = v;
    H.off = Math.abs(lat) > 7.6;
    // track limits: three warnings, then a 5-second time penalty (and every fourth strike after that)
    if (!race.cfg.timeTrial && !race.formation && race.flag === 'green' && !race.chequered && (!PW.Settings || PW.Settings.get('penalties') !== false)) {
      const out = Math.abs(lat) > 8.6 && v > 15;
      if (out && !c.tlOut) {
        c.tlOut = true; c.tl = (c.tl || 0) + 1;
        if (c.tl % 4 === 0) { c.pen = (c.pen || 0) + 5; race.say(`PENALTY: 5 seconds for track limits (${c.pen} s in total).`, 'flag', c); D.onPenalty && D.onPenalty('TRACK LIMITS · +5 s'); }
        else { race.say(`Track limits warning ${c.tl % 4}/3. Keep it inside the white lines.`, 'player', c); D.onPenalty && D.onPenalty(`TRACK LIMITS ${c.tl % 4}/3`, true); }
      } else if (!out && Math.abs(lat) < 7.6) c.tlOut = false;
    }
    H.spun = Math.abs(psi) > 1.7;
    H.impact = Math.max(0, H.impact - dt * 2);
  };
})(window.PW);
