// PITWALL — blue flags with teeth (Driver mode). When a car a lap ahead closes in, it
// can't drive through you: if you stay on its racing line it is held up behind you.
// Move off the line (or lift on a straight) and it goes by. Hold it up for 5 seconds
// and race control warns you; 10 seconds and it's a 5-second penalty (a warning only
// when penalties are off). Full assists move you over by themselves.
(function (PW) {
  const UI = PW.UI, D = PW.Drive;
  const BF = (PW.BlueFlags = { WARN: 5, PEN: 10, GAP: 7 });
  const flash = (t, cls, ms) => UI && UI.flashDrive && UI.flashDrive(t, cls, ms);

  function blueBlock(dt) {
    const P = this.player, cfg = this.cfg || {};
    if (!P || !P.manual || P.state !== 'run' || this.flag !== 'green' || cfg.timeTrial || cfg.mp || this.chequered || !D || D.assist === 'full') { if (P) P.blueT = 0; return; } // Full assists keep you on the line, so they let the leader by for you
    const L = this.track.L;
    let o = null, gap = Infinity;
    for (const c of this.cars) {
      if (c === P || c.state !== 'run' || c.manual || c.remote || c.dist - P.dist < L * 0.5) continue;
      const g = PW.mod(P.dist - c.dist, L);
      if (g < 45 && g < gap) { gap = g; o = c; }
    }
    if (!o) { P.blueT = Math.max(0, (P.blueT || 0) - dt * 0.5); if (!P.blueT) P.blueWarned = false; return; }
    const line = D.lineLat(this.track, o.dist) + (o.passTarget >= 0 ? 3.2 : 0);
    const onLine = Math.abs((P.dlat || 0) - line) < 2.3 && Math.abs(P.dlat || 0) < 7.6;
    if (onLine) {
      if (gap < BF.GAP) { // held up: it can't go through you
        o.dist -= BF.GAP - gap; o.speed = Math.min(o.speed, P.speed || 0);
      }
      P.blueT = (P.blueT || 0) + dt;
    } else P.blueT = Math.max(0, (P.blueT || 0) - dt);
    const pen = !PW.Settings || PW.Settings.get('penalties') !== false;
    if (P.blueT > BF.WARN && !P.blueWarned) {
      P.blueWarned = true;
      this.say(`Race control: blue flags ignored. Let ${o.code} through now.`, 'flag', P);
      flash(`BLUE FLAGS · LET ${o.code} THROUGH`, 'warn', 2600);
    }
    if (P.blueT > BF.PEN) {
      P.blueT = 0; P.blueWarned = false;
      if (pen && !cfg.practiceSession) {
        P.pen = (P.pen || 0) + 5;
        this.say(`PENALTY: 5 seconds for ignoring blue flags (holding up ${o.code}).`, 'flag', P);
        flash('+5 s PENALTY · IGNORING BLUE FLAGS', 'bad', 3000);
      } else flash(`MOVE OVER · ${o.code} IS LAPPING YOU`, 'warn', 2400);
    }
  }
  BF.fn = blueBlock;

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (r && !r.blueBlock) r.blueBlock = blueBlock;
  };
})(window.PW);
